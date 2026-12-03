/* Two-step sign-in on Account › Security (SECURITY-R1 SEC-011; the doors are
   lib/actions/auth/mfa.ts, L1-MFA-READY.md §2–3).

   One button per state, and one question per screen after it:

     Off  → [Turn on] → the password → the QR code, the key as text and the first code from the
            app → the ten recovery codes, shown ONCE, with Download and Copy and an "I've saved
            these" tick → [Finish]. Two-step sign-in is on from the first code; Finish re-reads
            the page, which then says "On". (The first code's answer already re-renders the page
            — see `TwoStepSetup` for why the wizard survives that.)
     On   → [New recovery codes] (the password and a code, then ten new codes shown once) and,
            only when no seat requires it, [Turn off] (the password and a code).

   THE SECRETS ARE HELD IN THIS COMPONENT AND NOWHERE ELSE. `startEnrolAction` and
   `regenerateRecoveryCodesAction` answer them once, to this caller; the idempotency store keeps
   none of them (SEC-045). They live in React state until Finish and are never written to the
   browser's storage. The QR code is drawn here from the `otpauth://` link, by
   components/account/qr.ts — no image is fetched from anyone (house rule 8), because the link
   carries the secret. The download is a Blob built in the page; nothing leaves it.

   21st.dev (house rule 16), searched 25 Sep 2026: "OTP input", "two-factor setup QR recovery
   codes". Every OTP field in the catalog (ddoemonn/otp-input, coss p-otp-field-7,
   sean0205/c-input-otp-1, diarmuradi/two-factor-1, ahmedmayara/enable-2fa-card) is built on the
   `input-otp` package, which is not installed and which this lane may not add; and every 2FA
   card draws its QR code as an <img> from a CDN — a third-party request carrying the secret.
   So the code field is the stock shadcn <Input> through the house <Field> (one field, which
   also takes a pasted code and an autofilled one), and the QR code is ./qr-svg.tsx. */
'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

import { SubmitButton } from '@/components/app/submit-button'
import { IDLE, type ActionState } from '@/components/auth/action-state'
import { Field } from '@/components/auth/field'
import { PasswordField } from '@/components/auth/password-field'
import { Button } from '@/components/ui/button'
import { useRouter } from '@/i18n/navigation'
import {
  confirmEnrolAction,
  disableTwoFactorAction,
  regenerateRecoveryCodesAction,
  startEnrolAction,
  type MfaSecretsState,
} from '@/lib/actions/auth/mfa'
import { AccountBanner, fieldMessage, type BannerState } from './account-banner'
import type { CommonLabels, TwoStepLabels } from './labels'
import { QrCode } from './qr-svg'
import { useKeyedAction } from './use-keyed-action'

type Secrets = { totpUri: string; manualKey: string | null; recoveryCodes: readonly string[] }

/** The secrets an `ok` carries, or null when it carries none (a replayed key answers the
 *  outcome without them). */
function secretsOf(state: MfaSecretsState): Partial<Secrets> | null {
  if (state.status !== 'ok' || !('recoveryCodes' in state) || !Array.isArray(state.recoveryCodes) || state.recoveryCodes.length === 0) return null
  return { totpUri: state.totpUri, manualKey: state.manualKey ?? null, recoveryCodes: state.recoveryCodes }
}

/** An `ok` without its secrets is not a success this card can use: say so, as a failure. */
function asBanner(state: MfaSecretsState): BannerState {
  if (state.status === 'ok' && secretsOf(state) === null) return { status: 'error', code: 'secrets_missing', ref: state.ref }
  return state as BannerState
}

/** Tell the card once when an action answers ok. In an effect, because it updates the PARENT's
 *  state, which a child may not do while it renders; once per answer, by identity. */
function useOnOk<S extends { readonly status: string }>(state: S, onOk: (state: S) => void): void {
  const handled = useRef<S | null>(null)
  useEffect(() => {
    if (state.status === 'ok' && handled.current !== state) {
      handled.current = state
      onOk(state)
    }
  })
}

// ── turning it on ─────────────────────────────────────────────────────────

/* THE WIZARD OUTLIVES THE PAGE'S OWN RE-RENDER (final gate, 25 Sep 2026). The first code turns
   two-step sign-in on, and Better Auth answers it with a new session cookie; a Server Action that
   writes a cookie makes Next render the page again in the same response, so the card arrives
   saying On while this wizard still has the recovery codes to show. When "On" swapped this
   component for its On controls, the swap unmounted the wizard and the codes — shown once — were
   gone before anyone saw them. So this component stays mounted in both states: closed and off, it
   is the Turn on button; closed and on, it draws `children`, the On controls the page chose
   (New recovery codes, and Turn off when no seat requires it); mid-wizard it finishes the wizard
   whatever the page now says. Finish re-reads the page. */
export function TwoStepSetup({
  locale,
  email,
  labels,
  common,
  enabled = false,
  children,
}: {
  locale: 'en' | 'tr'
  email: string
  labels: TwoStepLabels
  common: CommonLabels
  /** Two-step sign-in is on, as the page read it. */
  enabled?: boolean
  /** What a person with two-step sign-in on is offered — drawn only while no wizard is open. */
  children?: ReactNode
}) {
  const [step, setStep] = useState<'closed' | 'password' | 'scan' | 'codes'>('closed')
  const [secrets, setSecrets] = useState<Secrets | null>(null)
  const router = useRouter()

  if (step === 'closed') {
    if (enabled) return <>{children}</>
    return (
      <Button type="button" size="sm" onClick={() => setStep('password')} data-testid="two-step-turn-on">
        {labels.turnOn}
      </Button>
    )
  }
  if (step === 'password') {
    return (
      <StartStep
        locale={locale}
        labels={labels}
        common={common}
        onCancel={() => setStep('closed')}
        onStarted={(s) => {
          setSecrets(s)
          setStep('scan')
        }}
      />
    )
  }
  if (step === 'scan' && secrets) {
    return <ScanStep locale={locale} secrets={secrets} labels={labels} common={common} onEnabled={() => setStep('codes')} />
  }
  if (step === 'codes' && secrets) {
    return <RecoveryCodes email={email} codes={secrets.recoveryCodes} labels={labels} onFinish={() => {
      setSecrets(null)
      setStep('closed')
      router.refresh()
    }} />
  }
  return null
}

function StartStep({
  locale,
  labels,
  common,
  onCancel,
  onStarted,
}: {
  locale: 'en' | 'tr'
  labels: TwoStepLabels
  common: CommonLabels
  onCancel: () => void
  onStarted: (s: Secrets) => void
}) {
  const { state, formAction, key } = useKeyedAction<MfaSecretsState>(startEnrolAction, IDLE)
  useOnOk(state, (ok) => {
    const s = secretsOf(ok)
    if (s && s.totpUri && s.recoveryCodes) onStarted({ totpUri: s.totpUri, manualKey: s.manualKey ?? null, recoveryCodes: s.recoveryCodes })
  })
  const banner = asBanner(state)
  return (
    <form action={formAction} noValidate className="max-w-[420px]" data-testid="two-step-password">
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="locale" value={locale} />
      <AccountBanner state={banner} common={common} />
      <PasswordField
        name="password"
        label={labels.password}
        autoComplete="current-password"
        labels={{ show: common.show, hide: common.hide }}
        error={fieldMessage(banner, 'password', labels.missingPassword)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton label={labels.continue} pendingLabel={common.working} />
        <Button type="button" variant="ghost" onClick={onCancel}>
          {common.cancel}
        </Button>
      </div>
    </form>
  )
}

function ScanStep({
  locale,
  secrets,
  labels,
  common,
  onEnabled,
}: {
  locale: 'en' | 'tr'
  secrets: Secrets
  labels: TwoStepLabels
  common: CommonLabels
  onEnabled: () => void
}) {
  const { state, formAction, key } = useKeyedAction<ActionState>(confirmEnrolAction, IDLE)
  useOnOk(state, () => onEnabled())
  return (
    <div className="flex flex-col gap-4" data-testid="two-step-scan">
      <p className="m-0">{labels.scan}</p>
      <div className="flex flex-wrap items-start gap-5">
        <QrCode value={secrets.totpUri} label={labels.qrLabel} />
        {secrets.manualKey ? (
          <div className="min-w-0">
            <p className="m-0 mb-1 text-footnote text-muted-foreground">{labels.keyLabel}</p>
            <code data-testid="two-step-key" className="block max-w-[26ch] break-words text-footnote">
              {secrets.manualKey}
            </code>
          </div>
        ) : null}
      </div>
      <form action={formAction} noValidate className="max-w-[320px]">
        <input type="hidden" name="idempotencyKey" value={key} />
        <input type="hidden" name="locale" value={locale} />
        <AccountBanner state={state} common={common} />
        <Field
          id="two-step-code"
          name="code"
          label={labels.code}
          hint={labels.codeHint}
          autoComplete="one-time-code"
          inputMode="numeric"
          required
          error={fieldMessage(state, 'code', labels.missingCode)}
        />
        <SubmitButton label={labels.confirm} pendingLabel={common.working} />
      </form>
    </div>
  )
}

// ── the recovery codes, shown once ────────────────────────────────────────

export function RecoveryCodes({
  email,
  codes,
  labels,
  onFinish,
}: {
  email: string
  codes: readonly string[]
  labels: TwoStepLabels
  onFinish: () => void
}) {
  const [saved, setSaved] = useState(false)
  const [missing, setMissing] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = `${labels.fileTitle}\n${email}\n${labels.fileBody}\n\n${codes.join('\n')}\n`

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'recovery-codes.txt'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="flex flex-col gap-3" data-testid="recovery-codes-step">
      <div>
        <h3 className="m-0 mb-1 text-body font-semibold">{labels.codesHeading}</h3>
        <p className="m-0 text-muted-foreground">{labels.codesBody}</p>
      </div>
      <ul data-testid="recovery-codes" className="m-0 grid max-w-[360px] list-none grid-cols-2 gap-x-6 gap-y-1 p-0">
        {codes.map((c) => (
          <li key={c}>
            <code className="text-footnote">{c}</code>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={download}>
          {labels.download}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={copy}>
          {labels.copy}
        </Button>
        {copied ? (
          <span role="status" className="text-footnote text-muted-foreground">
            {labels.copied}
          </span>
        ) : null}
      </div>
      <label className="flex min-h-[24px] items-center gap-2 text-body">
        <input
          type="checkbox"
          checked={saved}
          onChange={(e) => {
            setSaved(e.target.checked)
            if (e.target.checked) setMissing(false)
          }}
          className="size-4 shrink-0 accent-primary"
          data-testid="recovery-codes-saved"
        />
        {labels.saved}
      </label>
      {missing ? (
        <p role="alert" className="m-0 text-footnote text-destructive">
          {labels.savedMissing}
        </p>
      ) : null}
      <div>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            if (!saved) setMissing(true)
            else onFinish()
          }}
        >
          {labels.finish}
        </Button>
      </div>
    </div>
  )
}

// ── while it is on ────────────────────────────────────────────────────────

/** New recovery codes: the password and a code, then ten new codes shown once. */
export function NewRecoveryCodes({ locale, email, labels, common }: { locale: 'en' | 'tr'; email: string; labels: TwoStepLabels; common: CommonLabels }) {
  const [open, setOpen] = useState(false)
  const [codes, setCodes] = useState<readonly string[] | null>(null)
  const router = useRouter()

  if (codes) {
    return <RecoveryCodes email={email} codes={codes} labels={labels} onFinish={() => {
      setCodes(null)
      setOpen(false)
      router.refresh()
    }} />
  }
  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} data-testid="two-step-new-codes">
        {labels.newCodes}
      </Button>
    )
  }
  return <ConfirmedForm locale={locale} action={regenerateRecoveryCodesAction} submit={labels.newCodesSubmit} labels={labels} common={common} onCancel={() => setOpen(false)} onOk={(s) => setCodes(secretsOf(s)?.recoveryCodes ?? null)} />
}

/** Turn it off: the password and a code. Offered only when no seat requires it. */
export function TurnOffTwoStep({ locale, labels, common }: { locale: 'en' | 'tr'; labels: TwoStepLabels; common: CommonLabels }) {
  const [open, setOpen] = useState(false)
  const [off, setOff] = useState(false)
  const router = useRouter()
  useEffect(() => {
    if (off) router.refresh()
  }, [off, router])

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} data-testid="two-step-turn-off">
        {labels.turnOff}
      </Button>
    )
  }
  return <ConfirmedForm locale={locale} action={disableTwoFactorAction} submit={labels.offSubmit} labels={labels} common={common} onCancel={() => setOpen(false)} onOk={() => setOff(true)} />
}

/** The password and a code (six digits, or a recovery code), posted to one of the two actions
 *  that carry their own confirmation. */
function ConfirmedForm({
  locale,
  action,
  submit,
  labels,
  common,
  onCancel,
  onOk,
}: {
  locale: 'en' | 'tr'
  action: (prev: MfaSecretsState, form: FormData) => Promise<MfaSecretsState>
  submit: string
  labels: TwoStepLabels
  common: CommonLabels
  onCancel: () => void
  onOk: (state: MfaSecretsState) => void
}) {
  const { state, formAction, key } = useKeyedAction<MfaSecretsState>(action, IDLE)
  useOnOk(state, onOk)
  const banner = state as BannerState
  return (
    <form action={formAction} noValidate className="max-w-[420px]">
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="locale" value={locale} />
      <AccountBanner state={banner} common={common} />
      <PasswordField
        name="password"
        label={labels.password}
        autoComplete="current-password"
        labels={{ show: common.show, hide: common.hide }}
        error={fieldMessage(banner, 'password', labels.missingPassword)}
      />
      <Field
        id="two-step-confirm-code"
        name="code"
        label={labels.confirmCode}
        autoComplete="one-time-code"
        required
        error={fieldMessage(banner, 'code', labels.missingCode)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton label={submit} pendingLabel={common.working} />
        <Button type="button" variant="ghost" onClick={onCancel}>
          {common.cancel}
        </Button>
      </div>
    </form>
  )
}
