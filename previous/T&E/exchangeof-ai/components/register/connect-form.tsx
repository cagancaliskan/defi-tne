/* The connect flow's form (PRD §2.2; product.md §1.3 /register/sources/new). The credential
   field is a password input with autocomplete off; the value is posted once and never
   rendered back. The verdict is the product: a refusal names the narrower read-only role.

   The narrower scopes stay visible, in their exact spelling (Wave 1 quiet pass): they are what
   the reader must type into the provider's console, the same kind of identifier the
   instructions above print — not a reason code to fold away.

   FROM HOME (W4-L2, 26 Sep 2026; w4-settings-front.md §5.2). Settings › Connections opens this
   form in its connect sheet, the provider chosen in the sheet's first step. Opened from Home's
   "Connect your billing data" row, the sheet passes `returnTo` (Home with `?done=data`): a
   connected source sends the reader back there. A source whose export is not backfilled does
   not: its note ("history starts on …; earlier months cannot be recovered") is the one thing the
   reader must read before leaving, so it stays on screen. Without JavaScript the form posts and
   the page re-renders in place, as before. */
'use client'

import { useEffect } from 'react'

import { Stamp } from '@/components/figure/stamp'
import { useRouter } from '@/i18n/navigation'
import { Banner, FieldError, Labelled, RegisterForm, Submit, inputClass, type BannerLabels } from './form'
import { fillParts } from './sentence'
import { connectSourceAction } from '@/lib/actions/register/sources'

export type ConnectLabels = {
  externalAccountId: string
  externalAccountIdHint: string
  displayName: string
  credential: string
  credentialHint: string
  submit: string
  submitting: string
  narrower: string
  notBackfilled: string
  banner: BannerLabels
}

/** Goes to `to` once, when it mounts (after an ok). */
function ReturnOnOk({ to }: { to: string }) {
  const router = useRouter()
  useEffect(() => {
    router.replace(to)
    router.refresh()
  }, [to, router])
  return null
}

export function ConnectForm({ provider, locale, labels, returnTo }: { provider: string; locale: 'en' | 'tr'; labels: ConnectLabels; returnTo?: string }) {
  return (
    <RegisterForm action={connectSourceAction} locale={locale} hidden={{ provider }}>
      {(state) => (
        <>
          {returnTo && state.status === 'ok' && state.code === 'source_connected' ? <ReturnOnOk to={returnTo} /> : null}
          <Banner
            state={state}
            labels={labels.banner}
            fieldNames={{ externalAccountId: labels.externalAccountId, displayName: labels.displayName, credential: labels.credential }}
            anchors={{ externalAccountId: 'cn-account', displayName: 'cn-name', credential: 'cn-credential' }}
          />
          {state.status === 'refused' && state.detail ? (
            <p className="-mt-2 mb-4 text-caption" data-narrower>
              {labels.narrower} <code>{state.detail}</code>
            </p>
          ) : null}
          {state.status === 'ok' && state.code === 'source_connected_not_backfilled' && state.detail ? (
            <p role="note" className="mb-4 rounded-md bg-muted px-3 py-2 text-footnote" data-not-backfilled>
              {/* The date as a date ("14 Sep 2026"), never the ISO string the action returns. */}
              {fillParts(labels.notBackfilled, { date: <Stamp iso={state.detail} mode="dateOnly" /> })}
            </p>
          ) : null}
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Labelled id="cn-account" label={labels.externalAccountId} hint={labels.externalAccountIdHint}>
              <input id="cn-account" name="externalAccountId" className={inputClass} required autoComplete="off" />
              <FieldError state={state} name="externalAccountId" />
            </Labelled>
            <Labelled id="cn-name" label={labels.displayName}>
              <input id="cn-name" name="displayName" className={inputClass} required autoComplete="off" />
              <FieldError state={state} name="displayName" />
            </Labelled>
            <Labelled id="cn-credential" label={labels.credential} hint={labels.credentialHint} wide>
              <input id="cn-credential" name="credential" type="password" className={inputClass} required autoComplete="off" spellCheck={false} />
              <FieldError state={state} name="credential" />
            </Labelled>
          </div>
          <Submit label={labels.submit} pendingLabel={labels.submitting} />
        </>
      )}
    </RegisterForm>
  )
}
